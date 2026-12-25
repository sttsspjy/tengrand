// node transitions/louvre/real.mjs shutter --mix=loud:quote,steppe:hero --p=0.1,0.3 (real worlds through the player; p is inside the transition)
import { chromium } from "playwright-core"; import { execFileSync } from "node:child_process"; import fs from "node:fs"; import path from "node:path"; import os from "node:os";
const args = process.argv.slice(2), flag = (k, d) => { const a = args.find((s) => s === `--${k}` || s.startsWith(`--${k}=`)); return a ? (a.includes("=") ? a.slice(k.length + 3) : true) : d; };
const ids = args.find((a) => !a.startsWith("--")).split(","), mobile = !!flag("mobile"), W = +flag("w", mobile ? 390 : 1600), H = +flag("h", mobile ? 844 : 900);
const dir = path.resolve("shots/mix"); fs.mkdirSync(dir, { recursive: true });
const locks = path.join(os.tmpdir(), "tg-shot-locks"); fs.mkdirSync(locks, { recursive: true }); const held = [], fps = !!flag("fps");
const free = () => { while (held.length) fs.rmSync(held.pop(), { force: true }); }; process.on("exit", free);
const t0 = Date.now(), need = fps ? 4 : 1;
while (held.length < need) { for (let i = 0; i < 4 && held.length < need; i++) { const f = path.join(locks, `s${i}`); if (held.includes(f)) continue; try { if (fs.existsSync(f) && Date.now() - fs.statSync(f).mtimeMs > 150000) fs.rmSync(f, { force: true }); fs.writeFileSync(f, String(process.pid), { flag: "wx" }); held.push(f); } catch {} } if (held.length < need) await new Promise((r) => setTimeout(r, 300 + Math.random() * 400)); if (Date.now() - t0 > 480000) { console.log("no slot"); process.exit(1); } }
const wd = setTimeout(() => { console.log("timeout"); process.exit(1); }, 135000);
const ps = String(flag("p", "0-1x12")), m = ps.match(/^([\d.]+)-([\d.]+)x(\d+)$/), list = m ? Array.from({ length: +m[3] }, (_, i) => +m[1] + ((m[2] - m[1]) * i) / (m[3] - 1)) : ps.split(",").map(Number);
const br = await chromium.launch({ channel: "msedge", headless: true, args: ["--use-angle=d3d11", "--ignore-gpu-blocklist", "--disable-features=LocalNetworkAccessChecks"] });
const page = await br.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: mobile ? 2 : 1 }); const errs = [];
page.on("console", (c) => (c.type() === "error" || /WebGL|GL_/.test(c.text())) && errs.push(c.text().slice(0, 900))); page.on("pageerror", (e) => errs.push(String(e.stack).slice(0, 900)));
// The dev server keeps an old list of worlds inside player.js; a query makes it read the folders again.
await page.route("**/play.html*", async (r) => { const q = await r.fetch(); await r.fulfill({ response: q, body: (await q.text()).replaceAll("player/player.js", `player/player.js?fresh=${Date.now()}`) }); });
await page.route("**/play.html?html-proxy*", async (r) => { const q = await r.fetch(); await r.fulfill({ response: q, body: (await q.text()).replace(/player\/player\.js(\?[^"']*)?/g, `player/player.js?fresh=${Date.now()}`) }); });
const out = {}, id = ids[0], mix = flag("mix");
await page.goto(`http://127.0.0.1:3217/play.html?mix=${mix}&t=${ids.join(",")}${flag("palettes") ? `&palettes=${flag("palettes")}` : ""}${flag("still") ? "&still" : ""}`); await page.waitForFunction(() => window.__play, null, { timeout: 60000 }).catch(() => {});
const segs = await page.evaluate(() => window.__play?.segs.filter((s) => s.type === "trans").map((s) => [s.a, s.b])) ?? []; let n = 0;
for (const [k, [y0, y1]] of segs.entries()) {
  await page.evaluate((y) => window.__play.force(y), Math.max(0, y0 - 0.02)); await page.waitForTimeout(400);
  await page.evaluate(() => Promise.race([window.__play.ready(), new Promise((r) => setTimeout(r, 25000))])); await page.waitForTimeout(500);
  await page.evaluate((y) => window.__play.force(y), y0 + (y1 - y0) * 0.02); await page.waitForTimeout(1500); // enter from the start, as a visitor does: a jump into the middle shows the slow-machine dissolve
  const files = [], name = `${flag("out", "f1-real")}-${ids[k]}${ids.indexOf(ids[k]) < k ? k : ""}${mobile ? "-m" : ""}`;
  for (const [i, p] of list.entries()) { await page.evaluate((v) => window.__play.force(v), y0 + (y1 - y0) * p); await page.waitForTimeout(i ? 260 : 900); const f = path.join(dir, `${name}_${String(i).padStart(2, "0")}.jpg`); await page.screenshot({ path: f, type: "jpeg", quality: 90 }); files.push(f); }
  if (fps) out[ids[k]] = await page.evaluate(async ([a, b]) => { const f = []; let l = performance.now(); const t0 = l; await new Promise((res) => { const step = (n) => { f.push(n - l); l = n; const k = ((n - t0) / 3500) % 1; window.__play.force(a + (b - a) * Math.max(0.001, k)); n - t0 < 7000 ? requestAnimationFrame(step) : res(); }; requestAnimationFrame(step); }); f.sort((x, y) => x - y); return { avg: +(1000 / (f.reduce((x, y) => x + y, 0) / f.length)).toFixed(0), p95: +f[Math.floor(f.length * 0.95)].toFixed(1) }; }, [y0, y1]);
  const l = path.join(dir, `${name}.txt`), cols = mobile ? 6 : 3; fs.writeFileSync(l, files.map((f) => `file '${f.replaceAll("\\", "/")}'`).join("\n")); const sheet = path.join(dir, `${name}_sheet.jpg`); execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-r", "1", "-i", l, "-vf", `scale=${mobile ? 300 : 800}:-1,tile=${cols}x${Math.ceil(files.length / cols)}:padding=6`, "-frames:v", "1", "-q:v", "2", sheet]); fs.rmSync(l); if (!flag("full")) files.forEach((f) => fs.rmSync(f));
}
out.errors = [...new Set([...errs, ...(await page.evaluate(() => window.__play?.errors ?? ["no player"]))])].slice(0, 5); await br.close(); clearTimeout(wd); free(); console.log(JSON.stringify(out, null, 1)); process.exit(0);
