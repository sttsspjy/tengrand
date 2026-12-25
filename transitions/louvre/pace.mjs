// Where in its travel a transition is slow: average and worst frame per tenth of t, in the real player. node transitions/louvre/pace.mjs doorway house:hero,steppe:hero
import { chromium } from "playwright-core"; import fs from "node:fs"; import path from "node:path"; import os from "node:os";
const [id, mix] = process.argv.slice(2), locks = path.join(os.tmpdir(), "tg-shot-locks"), held = []; fs.mkdirSync(locks, { recursive: true });
const free = () => { while (held.length) fs.rmSync(held.pop(), { force: true }); }; process.on("exit", free); for (const s of ["SIGTERM", "SIGINT"]) process.on(s, () => process.exit(1));
while (held.length < 4) { for (let i = 0; i < 4; i++) { const f = path.join(locks, `s${i}`); if (held.includes(f)) continue; try { if (fs.existsSync(f) && Date.now() - fs.statSync(f).mtimeMs > 150000) fs.rmSync(f, { force: true }); fs.writeFileSync(f, String(process.pid), { flag: "wx" }); held.push(f); } catch {} } if (held.length < 4) await new Promise((r) => setTimeout(r, 300)); }
setTimeout(() => { console.log("timeout"); process.exit(1); }, 100000);
const br = await chromium.launch({ channel: "msedge", headless: true, args: ["--use-angle=d3d11", "--ignore-gpu-blocklist"] }), page = await br.newPage({ viewport: { width: 1600, height: 900 } });
await page.route("**/play.html*", async (r) => { const q = await r.fetch(); await r.fulfill({ response: q, body: (await q.text()).replaceAll("player/player.js", `player/player.js?fresh=${Date.now()}`) }); });
await page.route("**/play.html?html-proxy*", async (r) => { const q = await r.fetch(); await r.fulfill({ response: q, body: (await q.text()).replace(/player\/player\.js(\?[^"']*)?/g, `player/player.js?fresh=${Date.now()}`) }); });
page.on("pageerror", (e) => console.log("error", String(e).slice(0, 200)));
await page.goto(`http://127.0.0.1:3217/play.html?mix=${mix}&t=${id}`); await page.waitForFunction(() => window.__play, null, { timeout: 60000 });
const [a, b] = await page.evaluate(() => { const s = window.__play.segs.find((s) => s.type === "trans"); return [s.a, s.b]; });
await page.evaluate((y) => window.__play.force(y), a + 0.01); await page.evaluate(() => window.__play.ready()); await page.waitForTimeout(2500);
console.log(id, mix, JSON.stringify(await page.evaluate(async ([a, b]) => { const out = []; for (let k = 0; k < 10; k++) { const f = []; let l = 0; await new Promise((res) => { const step = (n) => { if (l) f.push(n - l); l = n; window.__play.force(a + (b - a) * (k + (f.length % 100) / 100) / 10); f.length < 200 ? requestAnimationFrame(step) : res(); }; requestAnimationFrame(step); }); f.sort((x, y) => x - y); out.push(`${(f.reduce((x, y) => x + y) / f.length).toFixed(1)}/${f[Math.floor(f.length * 0.95)].toFixed(1)}`); } return out; }, [a, b])));
await br.close(); free(); process.exit(0);
