// Clicks a skill in the list and checks that it opens and the cord travels to its knot. node worlds/cord/gen/click.mjs
import { chromium } from "playwright-core";
const br = await chromium.launch({ channel: "msedge", headless: true, args: ["--use-angle=d3d11", "--ignore-gpu-blocklist"] });
const page = await br.newPage({ viewport: { width: 1600, height: 900 } }), errs = []; page.on("pageerror", (e) => errs.push(e.message)); page.on("console", (m) => m.type() === "error" && errs.push(m.text()));
await page.route(/player\/player\.js$/, async (r) => { const res = await r.fetch({ url: r.request().url() + "?w=cost" + Math.floor(Date.now() / 6e4) }); r.fulfill({ response: res }); });
await page.goto("http://127.0.0.1:3217/play.html?world=cord", { waitUntil: "load" }); await page.waitForFunction(() => window.__play); await page.evaluate(() => window.__play.ready());
await page.evaluate(async () => { const m = (await import("/worlds/cord/index.js")).default, d = document.createElement("div"); d.id = "mine"; d.style.cssText = "position:fixed;inset:0;z-index:99"; document.body.append(d);
  const w = await m.mount(d, { palette: "coral", reduced: false, width: 1600, height: 900 }); let t = 0; const go = () => { w.frame(3.17, (t += 0.008), 0.008, { x: 0, y: 0, active: false }); requestAnimationFrame(go); }; go(); });
await page.waitForTimeout(500); await page.click('#mine button[data-k="4"]'); await page.waitForTimeout(2500);
console.log(await page.evaluate(() => [...document.querySelectorAll("#mine button[data-k]")].map((b) => b.getAttribute("aria-expanded")).join(" ")), errs);
await page.screenshot({ path: "shots/cord/f2-click.jpg", type: "jpeg", quality: 85 }); await br.close();
