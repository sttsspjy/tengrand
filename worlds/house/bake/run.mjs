// node worlds/house/bake/run.mjs [--pal=pink,lapis] [--zones=0,1] [--spp=256] [--q=0.93]   (from the repo root, dev server running)
import { chromium } from "playwright-core"; import fs from "node:fs"; import path from "node:path"; import os from "node:os";
const f = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const here = path.resolve("worlds/house"), pals = f("pal", "pink").split(",").filter((p) => p !== "none"), spp = +f("spp", 256), q = +f("q", 0.93);
const locks = path.join(os.tmpdir(), "tg-shot-locks"); fs.mkdirSync(locks, { recursive: true }); let mine = null;
const free = () => mine && fs.rmSync(mine, { force: true }); process.on("exit", free);
while (!mine) { for (let i = 0; i < 4 && !mine; i++) { const l = path.join(locks, `s${i}`); try { fs.writeFileSync(l, String(process.pid), { flag: "wx" }); mine = l; } catch {} } if (!mine) await new Promise((r) => setTimeout(r, 400)); }
const beat = setInterval(() => { const n = new Date(); try { fs.utimesSync(mine, n, n); } catch {} }, 20000);
const br = await chromium.launch({ channel: "msedge", headless: true, args: ["--use-angle=d3d11", "--ignore-gpu-blocklist"] }); const page = await br.newPage();
page.on("console", (m) => m.type() === "error" && console.log("console:", m.text().slice(0, 1500))); page.on("pageerror", (e) => console.log("page:", String(e.stack ?? e).slice(0, 1500)));
await page.goto("http://127.0.0.1:3217/worlds/house/bake/bake.html"); await page.waitForFunction(() => window.ready, null, { timeout: 90000 });
const info = await page.evaluate(() => window.info()); if (f("info")) console.log(JSON.stringify(info, null, 0));
fs.writeFileSync(path.join(here, "tex/name.png"), Buffer.from(await page.evaluate(() => window.cutPng()), "base64"));
if (f("tree")) { const t = await page.evaluate((n) => window.treePng(n), +f("tree")); console.log("tree", t.nodes, t.leaves); fs.writeFileSync(path.join(here, "tex/tree.webp"), Buffer.from(t.data, "base64")); }
if (f("caustic")) fs.writeFileSync(path.join(here, "tex/caustic.webp"), Buffer.from(await page.evaluate(() => window.causticPng()), "base64"));
const zs = f("zones") != null ? f("zones").split(",").filter(Boolean).map(Number) : info.zones.map((_, i) => i); let bytes = 0; const t0 = Date.now();
for (const p of pals) { const dir = path.join(here, "lm", p); fs.mkdirSync(dir, { recursive: true }); const mf = path.join(here, "lm", `${p}.json`); const meta = fs.existsSync(mf) ? JSON.parse(fs.readFileSync(mf)) : {};
  for (const z of zs) { const s = []; for (let k = 0; k < info.zones[z].keys.length; k++) { const r = await page.evaluate(([p, z, k, spp, q]) => window.bake(p, z, k, spp, q), [p, z, k, spp, q]); if (r.err) console.log("gl error", r.err, p, z, k); const b = Buffer.from(r.data, "base64"); bytes += b.length; fs.writeFileSync(path.join(dir, `${z}_${k}.webp`), b); s.push(+r.scale.toFixed(4)); }
    meta[z] = s; fs.writeFileSync(mf, JSON.stringify(meta)); }
  console.log(p, "done", ((Date.now() - t0) / 1000).toFixed(0) + "s", (bytes / 1e6).toFixed(2) + " MB"); }
clearInterval(beat); await br.close(); free(); process.exit(0);
