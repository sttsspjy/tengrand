// checks: palette changed while the page is open
import { chromium } from "playwright-core";
const br = await chromium.launch({ channel: "msedge", headless: true, args: ["--use-angle=d3d11", "--ignore-gpu-blocklist"] });
const p = await br.newPage({ viewport: { width: 1600, height: 900 } }); const errs = []; p.on("console", (x) => x.type() === "error" && errs.push(x.text())); p.on("pageerror", (e) => errs.push(String(e)));
await p.route("**/player/player.js", async (r) => { const q = await fetch("http://127.0.0.1:3217/player/player.js?v=" + Date.now()); r.fulfill({ status: 200, contentType: "text/javascript", body: await q.text() }); });
await p.goto("http://127.0.0.1:3217/play.html?world=house"); await p.waitForFunction(() => window.__play); await p.evaluate(() => window.__play.ready());
await p.evaluate(() => { const q = window.__play; q.force(q.posOf(3, 0.31)); }); await p.waitForTimeout(700);
for (const [id, ms] of [["lapis", 700], ["evening", 2600], ["pink", 2600]]) { await p.evaluate((i) => window.__play.setPalette("house", i), id); await p.waitForTimeout(ms); await p.screenshot({ path: `shots/house/swap_${id}.jpg`, type: "jpeg", quality: 80 }); }
console.log("errors", errs, await p.evaluate(() => window.__play.errors)); await br.close();
