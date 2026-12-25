// Real frame times while the quote rings, and the string answering the pointer. node worlds/cord/gen/hold.mjs
import { chromium } from "playwright-core";
const br = await chromium.launch({ channel: "msedge", headless: true, args: ["--use-angle=d3d11", "--ignore-gpu-blocklist"] });
const page = await br.newPage({ viewport: { width: 1600, height: 900 } }), errs = []; page.on("console", (m) => m.type() === "error" && errs.push(m.text())); page.on("pageerror", (e) => errs.push(String(e)));
await page.route(/player\/player\.js$/, async (r) => { const res = await r.fetch({ url: r.request().url() + "?w=hold" + Math.floor(Date.now() / 6e4) }); r.fulfill({ response: res }); });
const t0 = Date.now(); await page.goto("http://127.0.0.1:3217/play.html?world=cord", { waitUntil: "load" }); await page.waitForFunction(() => window.__play); await page.evaluate(() => window.__play.ready()); console.log("load ms", Date.now() - t0);
const at = (u) => page.evaluate((v) => { const p = window.__play; p.force(p.posOf(Math.floor(v), v % 1)); }, u);
for (const u of [0.3, 1.5, 2.5, 4.54, 5.5]) { await at(u); await page.waitForTimeout(700); console.log(u, JSON.stringify(await page.evaluate(() => new Promise((res) => { const d = []; let l = performance.now(); const f = (t) => { const n = performance.now(); d.push(n - l); l = n; d.length < 700 ? requestAnimationFrame(f) : (d.sort((a, b) => a - b), res({ avg: +(1000 / (d.reduce((a, b) => a + b) / d.length)).toFixed(0), p95: +d[665].toFixed(1), worst: +d[699].toFixed(1) })); }; requestAnimationFrame(f); })))); }
const s = (n) => page.screenshot({ path: `shots/cord/f2-pull_${n}.jpg`, type: "jpeg", quality: 88 });
await at(0.9); await page.waitForTimeout(300); await at(1.5); for (const [n, w] of [["ring0", 350], ["ring1", 900], ["ring2", 2000], ["ring3", 3000], ["ring4", 3000]]) { await page.waitForTimeout(w); await s(n); }
await page.mouse.move(700, 380); await page.waitForTimeout(100); await page.mouse.move(700, 545, { steps: 12 }); await page.waitForTimeout(250); await s(0); await page.mouse.move(700, 660, { steps: 12 }); await page.waitForTimeout(250); await s(1); await page.mouse.move(700, 860, { steps: 6 }); await page.waitForTimeout(60); await s(2); await page.waitForTimeout(500); await s(3); await page.mouse.move(5, 5);
await at(5.5); await page.waitForTimeout(500); for (let i = 0; i < 12; i++) { await page.keyboard.press("Tab"); const h = await page.evaluate(() => document.activeElement?.href ?? ""); if (h) console.log("focus", h.slice(0, 12)); }
console.log("errors", errs.length, errs.slice(0, 3)); await br.close();
