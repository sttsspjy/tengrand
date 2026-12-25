// what one frame really costs: graphics time (timer queries, lowest and middle of many) and script time, scene by scene, plus every long frame of a full walk
import { chromium } from "playwright-core";
import fs from "node:fs"; import os from "node:os"; import path from "node:path";
const locks = path.join(os.tmpdir(), "tg-shot-locks"); fs.mkdirSync(locks, { recursive: true }); let lock = null;
for (const t0 = Date.now(); !lock; ) { for (let i = 0; i < 4 && !lock; i++) { const f = path.join(locks, `s${i}`); try { fs.writeFileSync(f, String(process.pid), { flag: "wx" }); lock = f; } catch {} } if (!lock) { if (Date.now() - t0 > 480000) { console.log("no slot"); process.exit(1); } await new Promise((r) => setTimeout(r, 300)); } }
process.on("exit", () => fs.rmSync(lock, { force: true })); const beat = setInterval(() => fs.utimesSync(lock, new Date(), new Date()), 20000);
const br = await chromium.launch({ channel: "msedge", headless: true, args: ["--use-angle=d3d11", "--ignore-gpu-blocklist"] });
const p = await br.newPage({ viewport: { width: 1600, height: 900 } });
await p.addInitScript(() => {
  const get = HTMLCanvasElement.prototype.getContext, raf = window.requestAnimationFrame.bind(window); let gl = null, ext = null; const wait = []; window.__t = { gpu: [], cpu: [] };
  HTMLCanvasElement.prototype.getContext = function (k, o) { const c = get.call(this, k, o); if (k === "webgl2" && c && this.isConnected !== undefined) { gl = c; ext = c.getExtension("EXT_disjoint_timer_query_webgl2"); } return c; };
  window.requestAnimationFrame = (cb) => raf((t) => {
    while (wait.length && gl.getQueryParameter(wait[0], gl.QUERY_RESULT_AVAILABLE)) { const q = wait.shift(); window.__t.gpu.push(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6); gl.deleteQuery(q); }
    let q = null; if (ext && wait.length < 8) { q = gl.createQuery(); try { gl.beginQuery(ext.TIME_ELAPSED_EXT, q); } catch { q = null; } }
    const a = performance.now(); cb(t); window.__t.cpu.push(performance.now() - a); if (q) { gl.endQuery(ext.TIME_ELAPSED_EXT); wait.push(q); }
  });
});
await p.route("**/player/player.js", async (r) => { const q = await fetch("http://127.0.0.1:3217/player/player.js?v=" + Date.now()); r.fulfill({ status: 200, contentType: "text/javascript", body: await q.text() }); });
await p.goto("http://127.0.0.1:3217/play.html?world=house"); await p.waitForFunction(() => window.__play); await p.evaluate(() => window.__play.ready()); await p.waitForTimeout(1500);
for (const u of [0.3, 0.7, 0.92, 1.1, 1.55, 1.9, 2.05, 2.5, 2.8, 2.95, 3.3, 3.8, 3.97, 4.03, 4.19, 4.3, 4.42, 4.64, 4.74, 4.86, 4.95, 5.6]) {
  await p.evaluate((v) => { const q = window.__play; q.force(q.posOf(Math.floor(v), v % 1)); }, u); await p.waitForTimeout(250);
  const r = await p.evaluate(async () => { window.__t.gpu = []; window.__t.cpu = []; await new Promise((r) => setTimeout(r, 700)); const f = (a, k) => a.sort((x, y) => x - y)[Math.floor((a.length - 1) * k)]?.toFixed(2); return `gpu low ${f(window.__t.gpu, 0.1)} mid ${f(window.__t.gpu, 0.5)}  script mid ${f(window.__t.cpu, 0.5)} p95 ${f(window.__t.cpu, 0.95)} n ${window.__t.cpu.length}`; });
  console.log(u, r);
}
for (const pass of [1, 2]) console.log("walk", pass, await p.evaluate(() => new Promise((res) => { const q = window.__play, t0 = performance.now(), out = []; let last = t0; const step = () => { const n = performance.now(), k = (n - t0) / 14000; if (n - last > 25) out.push(`${(q.total * k).toFixed(2)}:${(n - last).toFixed(0)}ms script ${window.__t.cpu.at(-1)?.toFixed(0)}`); last = n; q.force(q.total * Math.min(1, k)); k < 1 ? requestAnimationFrame(step) : res(out.join(" | ") || "no long frame"); }; step(); })));
clearInterval(beat); await br.close();
