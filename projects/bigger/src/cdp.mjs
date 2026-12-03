// Headless Chrome over the DevTools protocol, no libraries (Node ≥ 22: global WebSocket).
// A tiny static server serves the project folder, so pages can fetch their data and fonts.
//
//   import { open } from "./cdp.mjs";
//   const b = await open();                       // Chrome + server
//   const p = await b.page(1920, 1080, "/07_Izvor/engine/film.html?fmt=16x9");
//   await p.eval("render(3.2)"); await p.png("out.png");
//   await b.close();                              // kills Chrome, deletes its profile, stops the server
import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const CHROME = ["C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"].find(f => fs.existsSync(f));
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json",
  ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp",
  ".woff2": "font/woff2", ".otf": "font/otf", ".ttf": "font/ttf", ".mp3": "audio/mpeg", ".opus": "audio/ogg", ".txt": "text/plain" };

function serve(roots) {
  return new Promise(res => {
    const srv = http.createServer((q, r) => {
      const u = decodeURIComponent(new URL(q.url, "http://x").pathname);
      // "/_fonts/..." maps to the font cache, everything else to the project
      let f = null;
      for (const [pre, dir] of roots) if (u.startsWith(pre)) { f = path.join(dir, u.slice(pre.length)); break; }
      if (!f || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end(); return; }
      r.writeHead(200, { "content-type": TYPES[path.extname(f).toLowerCase()] || "application/octet-stream", "cache-control": "no-store" });
      fs.createReadStream(f).pipe(r);
    });
    srv.listen(0, "127.0.0.1", () => res(srv));
  });
}

export async function open({ roots = [["/_fonts/", "D:/_bigger_tmp/fonts/x/"], ["/", ROOT]] } = {}) {
  const srv = await serve(roots);
  const base = `http://127.0.0.1:${srv.address().port}`;
  const prof = fs.mkdtempSync(path.join("D:/_bigger_tmp", "chrome-"));
  const ch = spawn(CHROME, ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${prof}`, "--no-first-run",
    "--no-default-browser-check", "--hide-scrollbars", "--mute-audio", "--force-color-profile=srgb",
    "--disable-background-timer-throttling", "--disable-renderer-backgrounding", "--disable-features=Translate", "about:blank"],
    { stdio: "ignore" });
  let port = null;
  for (let i = 0; i < 200 && !port; i++) {
    await new Promise(r => setTimeout(r, 100));
    try { port = fs.readFileSync(path.join(prof, "DevToolsActivePort"), "utf8").split("\n")[0]; } catch {}
  }
  if (!port) throw new Error("Chrome did not start");
  const ver = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json();
  const ws = new WebSocket(ver.webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  let id = 0;
  const pending = new Map(), listeners = [];
  ws.onmessage = ev => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) {
      const { res, rej } = pending.get(m.id); pending.delete(m.id);
      m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result);
    } else if (m.method) listeners.forEach(l => l(m));
  };
  const send = (method, params = {}, sessionId) => new Promise((res, rej) => {
    const i = ++id; pending.set(i, { res, rej });
    ws.send(JSON.stringify({ id: i, method, params, ...(sessionId ? { sessionId } : {}) }));
  });

  async function page(w, h, url, { scale = 1 } = {}) {
    const { targetId } = await send("Target.createTarget", { url: "about:blank" });
    const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
    const s = (m, p) => send(m, p, sessionId);
    await s("Page.enable"); await s("Runtime.enable");
    const errors = [];
    listeners.push(m => {
      if (m.sessionId !== sessionId) return;
      if (m.method === "Runtime.exceptionThrown") errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
      if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") errors.push(m.params.args.map(a => a.value ?? a.description).join(" "));
    });
    await s("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: scale, mobile: false });
    const loaded = new Promise(r => listeners.push(m => { if (m.sessionId === sessionId && m.method === "Page.loadEventFired") r(); }));
    await s("Page.navigate", { url: base + url });
    await loaded;
    const p = {
      errors,
      async eval(expr) {
        const r = await s("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true });
        if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
        return r.result.value;
      },
      async pngBuf() {
        const r = await s("Page.captureScreenshot", { format: "png", fromSurface: true, optimizeForSpeed: true });
        return Buffer.from(r.data, "base64");
      },
      async shot(opt) {
        const r = await s("Page.captureScreenshot", Object.assign({ fromSurface: true }, opt));
        return Buffer.from(r.data, "base64");
      },
      async png(out) { fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, await p.pngBuf()); },
      async resize(w2, h2) { await s("Emulation.setDeviceMetricsOverride", { width: w2, height: h2, deviceScaleFactor: scale, mobile: false }); },
      close: () => send("Target.closeTarget", { targetId }),
    };
    if (await p.eval("typeof window.__ready")) await p.eval("window.__ready");
    return p;
  }

  async function close() {
    try { await send("Browser.close"); } catch {}
    ws.close();
    await new Promise(r => setTimeout(r, 600));
    try { ch.kill(); } catch {}
    srv.close();
    for (let i = 0; i < 10; i++) {
      try { fs.rmSync(prof, { recursive: true, force: true }); break; } catch { await new Promise(r => setTimeout(r, 500)); }
    }
  }
  return { page, close, base };
}

// Frames → ffmpeg (H.264 high, yuv420p). render(t) must be deterministic.
export async function film(p, { frames, fps = 25, t0 = 0, out, crf = 16, audio = null, extra = [], every = 0, stills = null, fn = "render" }) {
  fs.mkdirSync(path.dirname(out), { recursive: true });
  const args = ["-v", "error", "-y", "-f", "image2pipe", "-framerate", String(fps), "-i", "-"];
  if (audio) args.push("-i", audio, "-c:a", "aac", "-b:a", "256k", "-ar", "48000", "-shortest");
  args.push("-c:v", "libx264", "-profile:v", "high", "-pix_fmt", "yuv420p", "-crf", String(crf), "-preset", "slow",
    "-movflags", "+faststart", ...extra, out);
  const ff = spawn("ffmpeg", args, { stdio: ["pipe", "inherit", "inherit"] });
  const done = new Promise(r => ff.on("close", r));
  for (let i = 0; i < frames; i++) {
    const t = t0 + i / fps;
    await p.eval(`${fn}(${t.toFixed(5)}, ${i})`);
    const buf = await p.pngBuf();
    if (stills && every && i % every === 0) { fs.mkdirSync(stills, { recursive: true }); fs.writeFileSync(path.join(stills, `f${String(i).padStart(4, "0")}.png`), buf); }
    if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once("drain", r));
    if (i % 50 === 0) process.stdout.write(`  ${path.basename(out)} ${i}/${frames}\r`);
  }
  ff.stdin.end();
  const code = await done;
  if (code !== 0) throw new Error("ffmpeg failed " + code);
  console.log(`  ${path.basename(out)} ${frames} frames`);
}

export const tmp = () => os.tmpdir();

// The same with several workers, each in its own headless Chrome (background tabs do not paint)
export async function filmPar(url, W, H, { frames, fps = 25, t0 = 0, out, crf = 16, audio = null, workers = 3, fn = "render", extra = [] }) {
  fs.mkdirSync(path.dirname(out), { recursive: true });
  const browsers = [], pages = [];
  for (let w = 0; w < workers; w++) { const b = await open(); browsers.push(b); pages.push(await b.page(W, H, url)); }
  const args = ["-v", "error", "-y", "-f", "image2pipe", "-framerate", String(fps), "-i", "-"];
  if (audio) args.push("-i", audio, "-c:a", "aac", "-b:a", "256k", "-ar", "48000", "-shortest");
  args.push("-c:v", "libx264", "-profile:v", "high", "-pix_fmt", "yuv420p", "-crf", String(crf), "-preset", "slow",
    "-movflags", "+faststart", ...extra, out);
  const ff = spawn("ffmpeg", args, { stdio: ["pipe", "inherit", "inherit"] });
  const done = new Promise(r => ff.on("close", r));
  const bufs = new Map();
  let next = 0;
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const writer = (async () => {
    while (next < frames) {
      if (!bufs.has(next)) { await sleep(5); continue; }
      const buf = bufs.get(next); bufs.delete(next); next++;
      if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once("drain", r));
      if (next % 50 === 0) console.log(`  ${path.basename(out)} ${next}/${frames}`);
    }
  })();
  try {
    await Promise.all(pages.map(async (p, w) => {
      for (let i = w; i < frames; i += workers) {
        while (i - next > workers * 8) await sleep(10);
        await p.eval(`${fn}(${(t0 + i / fps).toFixed(5)}, ${i})`);
        bufs.set(i, await p.pngBuf());
      }
    }));
    await writer;
  } finally {
    ff.stdin.end();
    for (const p of pages) if (p.errors.length) console.log("page errors:", p.errors.slice(0, 3));
    for (const b of browsers) await b.close();
  }
  const code = await done;
  if (code !== 0) throw new Error("ffmpeg failed " + code);
  console.log(`  ${path.basename(out)} ${frames} frames`);
}
