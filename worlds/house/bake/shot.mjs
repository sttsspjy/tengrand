// Captures scenes from the running dev server (port 3217). At most 4 browsers run at once across all agents.
//   node tools/shot.mjs <world> --u=0.4,1.5,2.5            story positions (scene index + fraction)
//   node tools/shot.mjs <world> --strip=1.5-2.4x8          8 frames through a range, written as one contact sheet
//   node tools/shot.mjs --mix=a:hero,b:quote --t=louvre --p=0.5-3x8     positions in viewport heights of the mixed page
//   options: --mobile  --palette=id  --still (reduced motion)  --hover=x,y (0..1)  --click=x,y  --settle=900  --out=name  --w= --h=  --fps (measures alone, scrolling)
// Output: shots/<world>/<out>*.jpg and a JSON summary with console errors.
import { chromium } from "playwright-core";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
const args = process.argv.slice(2);
const flag = (k, d) => { const a = args.find((s) => s === `--${k}` || s.startsWith(`--${k}=`)); return a ? (a.includes("=") ? a.slice(k.length + 3) : true) : d; };
const world = args.find((a) => !a.startsWith("--"));
const mix = flag("mix"), mobile = !!flag("mobile"), fpsMode = !!flag("fps");
const W = +flag("w", mobile ? 390 : 1600), H = +flag("h", mobile ? 844 : 900);
const name = flag("out", mobile ? "m" : "s");
const dir = path.resolve("shots", world ?? "mix"); fs.mkdirSync(dir, { recursive: true });
const locks = path.join(os.tmpdir(), "tg-shot-locks"); fs.mkdirSync(locks, { recursive: true });
const SLOTS = 4, held = [];
const take = (i) => { const f = path.join(locks, `s${i}`); try { if (fs.existsSync(f) && Date.now() - fs.statSync(f).mtimeMs > 150000) fs.rmSync(f, { force: true }); fs.writeFileSync(f, String(process.pid), { flag: "wx" }); held.push(f); return true; } catch { return false; } };
const free = () => { while (held.length) fs.rmSync(held.pop(), { force: true }); };
process.on("exit", free); process.on("SIGINT", () => process.exit(1));
const need = fpsMode ? SLOTS : 1, t0 = Date.now();
while (held.length < need) { for (let i = 0; i < SLOTS && held.length < need; i++) if (!held.includes(path.join(locks, `s${i}`))) take(i); if (held.length < need) { if (fpsMode && (Date.now() - t0) % 7 === 0) free(); await new Promise((r) => setTimeout(r, 300 + Math.random() * 400)); } if (Date.now() - t0 > 480000) { console.log("no free browser slot after 8 minutes"); process.exit(1); } }
const watchdog = setTimeout(() => { console.log("shot timed out after 120s"); process.exit(1); }, 120000);
const range = (s) => { const m = s.match(/^([\d.]+)-([\d.]+)x(\d+)$/); return Array.from({ length: +m[3] }, (_, i) => +m[1] + ((+m[2] - +m[1]) * i) / (+m[3] - 1)); };
const strip = flag("strip") ?? flag("p"); const us = strip ? (/x/.test(strip) ? range(strip) : strip.split(",").map(Number)) : String(flag("u", "0.4")).split(",").map(Number);
const qs = new URLSearchParams(); if (world) qs.set("world", world); if (mix) qs.set("mix", mix); if (flag("t")) qs.set("t", flag("t")); if (flag("palette")) qs.set("palette", flag("palette")); if (flag("still")) qs.set("still", "");
const br = await chromium.launch({ channel: "msedge", headless: true, args: ["--use-angle=d3d11", "--ignore-gpu-blocklist"] });
const page = await br.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: mobile ? 2 : 1, isMobile: mobile, hasTouch: mobile });
const errors = []; page.on("console", (m) => m.type() === "error" && errors.push(m.text().slice(0, 600))); page.on("pageerror", (e) => errors.push(String(e.stack ?? e).slice(0, 800)));
await page.route("**/player/player.js", async (r) => { const q = await fetch("http://127.0.0.1:3217/player/player.js?v=" + Date.now()); r.fulfill({ status: 200, contentType: "text/javascript", body: await q.text() }); });
const start = Date.now();
await page.goto(`http://127.0.0.1:3217/play.html?${qs}`, { waitUntil: "load", timeout: 60000 });
await page.waitForFunction(() => window.__play, null, { timeout: 40000 }).catch(() => {});
await page.evaluate(() => Promise.race([window.__play?.ready(), new Promise((r) => setTimeout(r, 25000))])).catch((e) => errors.push(String(e)));
const loadMs = Date.now() - start; const settle = +flag("settle", 900), files = [];
await page.waitForTimeout(700);
const toPos = (v) => page.evaluate(([v, mixed]) => { const p = window.__play; const y = mixed ? v : p.posOf(Math.min(p.steps.length - 1, Math.floor(v)), v % 1); p.force(y); return y; }, [v, !!mix || !!flag("p")]);
let fps = null;
if (fpsMode) {
  const total = await page.evaluate(() => { window.__play.force(null); return window.__play.total; });
  await page.evaluate(async ([total]) => { window.__play.resetFps(); const t0 = performance.now(), D = 14000; let last = t0; const bins = (window.__bins = {}); await new Promise((res) => { const step = () => { const now = performance.now(), k = (now - t0) / D; { const q = window.__play.pos?.(); const key = typeof q === "number" ? q.toFixed(1) : (k * 6).toFixed(1); (bins[key] ??= []).push(now - last); last = now; } window.__play.force(total * Math.min(1, k)); k < 1 ? requestAnimationFrame(step) : res(); }; step(); }); }, [total]);
  fps = await page.evaluate(() => window.__play.fps()); if (flag("bins")) console.log(await page.evaluate(() => Object.entries(window.__bins).sort((a, b) => a[0] - b[0]).map(([k, v]) => { v.sort((a, b) => a - b); return k + ": " + v[v.length >> 1].toFixed(1) + "/" + v[Math.floor(v.length * 0.95)].toFixed(1); }).join("  ")));
} else {
  for (const [i, u] of us.entries()) {
    if (i === 0 || !strip) await toPos(Math.max(0, u - 0.12)).then(() => page.waitForTimeout(250));
    await toPos(u);
    const h = flag("hover") ?? flag("click"); if (h) { const [x, y] = h.split(",").map(Number); await page.mouse.move(x * W - 60, y * H - 30); await page.mouse.move(x * W, y * H, { steps: 8 }); if (flag("click")) await page.mouse.click(x * W, y * H); }
    await page.waitForTimeout(strip && i ? Math.min(settle, 350) : settle);
    const f = path.join(dir, `${name}_${String(i).padStart(2, "0")}_u${u.toFixed(2)}.jpg`); await page.screenshot({ path: f, type: "jpeg", quality: 88 }); files.push(f);
  }
}
const info = await page.evaluate(() => ({ playerErrors: window.__play?.errors ?? ["player did not start"], overflowX: document.documentElement.scrollWidth > innerWidth }));
await br.close(); clearTimeout(watchdog); free();
let sheet = null;
if (strip && files.length > 1) { const list = path.join(dir, `${name}.txt`); fs.writeFileSync(list, files.map((f) => `file '${f.replaceAll("\\", "/")}'`).join("\n")); sheet = path.join(dir, `${name}_sheet.jpg`); const cols = files.length <= 4 ? 2 : files.length <= 9 ? 3 : 4; execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-r", "1", "-i", list, "-vf", `scale=${mobile ? 360 : 800}:-1,tile=${cols}x${Math.ceil(files.length / cols)}:padding=6`, "-frames:v", "1", "-q:v", "3", sheet]); fs.rmSync(list); }
console.log(JSON.stringify({ world, mix, loadMs, fps, ...info, errors: [...new Set(errors)].slice(0, 6), sheet, files: sheet ? undefined : files }, null, 1));
process.exit(0);
