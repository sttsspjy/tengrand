// Scrolls a page top to bottom with real wheel events and reports frame times, long tasks and where the hitches are.
//   node scripts/perf.mjs <url> [--luid=0,66223] [--w=2560 --h=1440] [--dpr=1] [--cpu=4] [--secs=40] [--mobile]
import { chromium } from "playwright-core";
import { execFileSync } from "node:child_process";
const args = process.argv.slice(2), flag = (k, d) => { const a = args.find((s) => s === `--${k}` || s.startsWith(`--${k}=`)); return a ? (a.includes("=") ? a.slice(k.length + 3) : true) : d; };
const url = args.find((a) => !a.startsWith("--")), W = +flag("w", 2560), H = +flag("h", 1440), secs = +flag("secs", 40);
const launch = ["--ignore-gpu-blocklist", "--use-angle=d3d11"];
if (flag("luid")) launch.push(`--use-adapter-luid=${flag("luid")}`);
const br = await chromium.launch({ channel: "msedge", headless: true, args: launch });
const page = await br.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: +flag("dpr", 1) });
const errors = []; page.on("console", (m) => m.type() === "error" && errors.push(m.text().slice(0, 300))); page.on("pageerror", (e) => errors.push(String(e).slice(0, 300)));
const cdp = await page.context().newCDPSession(page);
await page.addInitScript(() => {
  window.__f = []; window.__lt = []; let l = performance.now();
  const t = (n) => { window.__f.push([n - l, scrollY]); l = n; requestAnimationFrame(t); }; requestAnimationFrame(t);
  new PerformanceObserver((li) => { for (const e of li.getEntries()) window.__lt.push([Math.round(e.startTime), Math.round(e.duration)]); }).observe({ entryTypes: ["longtask"] });
});
if (flag("cpu")) await cdp.send("Emulation.setCPUThrottlingRate", { rate: +flag("cpu") });
const t0 = Date.now();
await page.goto(url, { waitUntil: "load", timeout: 90000 });
await page.waitForFunction(() => window.__play || window.__site, null, { timeout: 60000 });
await page.evaluate(() => (window.__play ?? window.__site).ready());
const readyMs = Date.now() - t0;
const gpu = await page.evaluate(() => { const g = document.createElement("canvas").getContext("webgl2"); const r = g.getParameter(g.getExtension("WEBGL_debug_renderer_info").UNMASKED_RENDERER_WEBGL); g.getExtension("WEBGL_lose_context").loseContext(); return r; });
await page.waitForTimeout(1500);
const max = await page.evaluate(() => { window.__f.length = 0; window.__loadTasks = window.__lt.splice(0); return document.documentElement.scrollHeight - innerHeight; });
await page.mouse.move(W / 2, H / 2);
const N = Math.ceil(secs / 0.05), step = max / N, s0 = Date.now();
for (let i = 0; i < N; i++) { cdp.send("Input.dispatchMouseEvent", { type: "mouseWheel", x: W / 2 + Math.sin(i / 9) * 200, y: H / 2, deltaX: 0, deltaY: step }).catch(() => {}); const due = s0 + (i + 1) * 50; const w = due - Date.now(); if (w > 0) await page.waitForTimeout(w); }
await page.waitForTimeout(1200);
const r = await page.evaluate((H) => {
  const f = window.__f, ms = f.map((x) => x[0]).sort((a, b) => a - b), q = (p) => +ms[Math.floor((ms.length - 1) * p)].toFixed(1), total = ms.reduce((a, b) => a + b, 0);
  const bins = {}; for (const [d, y] of f) { const k = (Math.floor(y / H * 2) / 2).toFixed(1); (bins[k] ??= []).push(d); }
  const where = Object.entries(bins).sort((a, b) => a[0] - b[0]).map(([k, v]) => { const s = v.reduce((a, b) => a + b, 0); return `${k}:${Math.round(1000 / (s / v.length))}/${Math.round(Math.max(...v))}`; }).join(" ");
  return { fps: +(1000 / (total / ms.length)).toFixed(1), p50: q(.5), p95: q(.95), p99: q(.99), worst: q(1), over33: ms.filter((d) => d > 33.4).length, over100: ms.filter((d) => d > 100).length, longTasksScrolling: window.__lt.map((x) => x[1]), loadTasks: window.__loadTasks.map((x) => x[1]), "where vh:fps/worstMs": where, end: Math.round(scrollY / H * 10) / 10 };
}, H);
console.log(JSON.stringify({ gpu, size: `${W}x${H}`, readyMs, ...r, errors: [...new Set(errors)].slice(0, 5) }, null, 1));
await br.close();
