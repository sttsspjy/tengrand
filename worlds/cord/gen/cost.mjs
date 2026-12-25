// Time of one frame on the processor and, forced to finish, on the graphics card. node worlds/cord/gen/cost.mjs
import { chromium } from "playwright-core";
const br = await chromium.launch({ channel: "msedge", headless: true, args: ["--use-angle=d3d11", "--ignore-gpu-blocklist"] });
const page = await br.newPage({ viewport: { width: 1600, height: 900 } });
await page.route(/player\/player\.js$/, async (r) => { const res = await r.fetch({ url: r.request().url() + "?w=cost" + Math.floor(Date.now() / 6e4) }); r.fulfill({ response: res }); });
await page.goto("http://127.0.0.1:3217/play.html?world=cord", { waitUntil: "load" }); await page.waitForFunction(() => window.__play); await page.evaluate(() => window.__play.ready()); await page.waitForTimeout(800);
console.log(JSON.stringify(await page.evaluate(async () => {
  const m = (await import("/worlds/cord/index.js")).default, d = document.createElement("div"); d.style.cssText = "position:fixed;inset:0;z-index:99"; document.body.append(d);
  const w = await m.mount(d, { palette: "cobalt", reduced: false, width: 1600, height: 900 }), gl = d.querySelector("canvas").getContext("webgl2"), px = new Uint8Array(4), out = {};
  const p = { x: 0.5, y: 0.5, active: true }, fin = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
  for (const u of [0.2, 0.8, 0.95, 1.5, 2.5, 3.42, 3.8, 4.07, 4.2, 4.54, 4.75, 5.4, 5.8]) { for (let i = 0; i < 5; i++) w.frame(u, 1, 0.004, p); fin(); let c = 0, g = [], N = 30; for (let i = 0; i < N; i++) { const a = performance.now(); w.frame(u + i * 1e-4, 1 + i * 0.004, 0.004, p); const b = performance.now(); fin(); const e = performance.now(); c += b - a; g.push(e - a); } g.sort((a, b) => a - b); out[u] = [+(c / N).toFixed(2), +g[N >> 1].toFixed(2), +g[0].toFixed(2)]; }
  w.dispose(); return out; })).replaceAll("],", "],\n")); await br.close();
