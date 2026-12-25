// node transitions/set-b/look.mjs shutter,slot --ab=silo:chalk --p=0.05,0.2,0.5 [--p=0-1x12] [--mobile] [--fps] [--exact] [--still] [--out=x] [--full] [--w --h]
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
const br = await chromium.launch({ channel: "msedge", headless: true, args: ["--use-angle=d3d11", "--ignore-gpu-blocklist"] });
const page = await br.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: mobile ? 2 : 1 }); const errs = [];
page.on("console", (c) => (c.type() === "error" || /WebGL|GL_/.test(c.text())) && errs.push(c.text().slice(0, 900))); page.on("pageerror", (e) => errs.push(String(e.stack).slice(0, 900)));
const [a, b] = String(flag("ab", "silo:chalk")).split(":"), out = {};
await page.goto(`http://127.0.0.1:3217/transitions/set-b/test.html?a=${a}&b=${b}${flag("still") ? "&still" : ""}`); await page.waitForFunction(() => window.__t, null, { timeout: 40000 });
const shot = () => page.screenshot({ type: "png" });
const diff = (x, y, n) => { const p = [`${n}1`, `${n}2`].map((f) => path.join(os.tmpdir(), `setb-${process.pid}-${f}.png`)); fs.writeFileSync(p[0], x); fs.writeFileSync(p[1], y); const r = p.map((f) => execFileSync("ffmpeg", ["-loglevel", "error", "-i", f, "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], { maxBuffer: 1e8 })); p.forEach((f) => fs.rmSync(f)); let mx = 0, c = 0; for (let i = 0; i < r[0].length; i++) { const d = Math.abs(r[0][i] - r[1][i]); if (d > mx) mx = d; if (d > 2) c++; } return { max: mx, over2: c }; };
for (const id of ids) {
  const o = (out[id] = {}), name = `set-b-${flag("out", "")}${flag("out") ? "-" : ""}${id}${mobile ? "-m" : ""}`;
  await page.evaluate((i) => window.__t.use(i), id); o.mountMs = +(await page.evaluate(() => window.__t.mountMs())).toFixed(0);
  if (flag("hitch")) {   // where the slow frames are: straight into the move after a short wait
    await page.evaluate(() => window.__t.seek(0)); await page.waitForTimeout(+flag("hitch") > 1 ? +flag("hitch") : 1200);
    o.slow = await page.evaluate(() => new Promise((res) => { const s0 = performance.now(), slow = []; let l = s0, t = 0; const step = () => { const n = performance.now(); if (n - l > 14) slow.push([+t.toFixed(3), Math.round(n - l)]); l = n; t = Math.min(1, (n - s0) / 3000); window.__t.seek(t); t < 1 ? requestAnimationFrame(step) : res(slow); }; requestAnimationFrame(step); }));
  } else if (fps) { o.fps = await page.evaluate(() => window.__t.bench()); }
  else {
    const files = [];
    for (const [i, p] of list.entries()) { await page.evaluate((v) => window.__t.seek(v), p); await page.waitForTimeout(i ? 180 : 500); const f = path.join(dir, `${name}_${String(i).padStart(2, "0")}.jpg`); await page.screenshot({ path: f, type: "jpeg", quality: 90 }); files.push(f); }
    if (files.length > 1 && !flag("full")) { const l = path.join(dir, `${name}.txt`); fs.writeFileSync(l, files.map((f) => `file '${f.replaceAll("\\", "/")}'`).join("\n")); const cols = +flag("cols", mobile ? 6 : files.length <= 4 ? 2 : 3); o.sheet = path.join(dir, `${name}_sheet.jpg`); execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-r", "1", "-i", l, "-vf", `scale=${mobile ? 300 : 800}:-1,tile=${cols}x${Math.ceil(files.length / cols)}:padding=6`, "-frames:v", "1", "-q:v", "2", o.sheet]); fs.rmSync(l); files.forEach((f) => fs.rmSync(f)); } else o.files = files;
    if (flag("exact")) { const at = async (v) => { await page.evaluate((x) => window.__t.seek(x), v); await page.waitForTimeout(250); return shot(); }; const s0 = await at(0), s1 = await at(1), e0 = await at(0.004), e1 = await at(0.996); await page.evaluate(() => window.__t.end()); o.leftover = await page.evaluate(() => window.__t.styles()); await page.evaluate(() => window.__t.only("a")); await page.waitForTimeout(200); const pa = await shot(); await page.evaluate(() => window.__t.only("b")); await page.waitForTimeout(200); const pb = await shot(); await page.evaluate(() => window.__t.both()); o.t0 = diff(s0, pa, "a"); o.t1 = diff(s1, pb, "b"); o.near0 = diff(e0, pa, "c"); o.near1 = diff(e1, pb, "d"); }
  }
}
out.errors = [...new Set([...errs, ...(await page.evaluate(() => window.__t.errors))])].slice(0, 5); await br.close(); clearTimeout(wd); free(); console.log(JSON.stringify(out, null, 1)); process.exit(0);
