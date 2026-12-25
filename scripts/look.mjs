// Screenshots at fixed story positions, for comparing two builds of the site.
//   node scripts/look.mjs <url> <outDir> [--at=0.2,1.5] [--w=1920 --h=1080] [--dpr=1] [--luid=..] [--reduced]
import { chromium } from "playwright-core";
import { mkdirSync } from "node:fs";
const args = process.argv.slice(2), flag = (k, d) => { const a = args.find((s) => s === `--${k}` || s.startsWith(`--${k}=`)); return a ? (a.includes("=") ? a.slice(k.length + 3) : true) : d; };
const [url, out] = args.filter((a) => !a.startsWith("--")), W = +flag("w", 1920), H = +flag("h", 1080); mkdirSync(out, { recursive: true });
const launch = ["--ignore-gpu-blocklist", "--use-angle=d3d11"]; if (flag("luid")) launch.push(`--use-adapter-luid=${flag("luid")}`);
const br = await chromium.launch({ channel: "msedge", headless: true, args: launch });
const page = await br.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: +flag("dpr", 1), reducedMotion: flag("reduced") ? "reduce" : "no-preference" });
const errors = []; page.on("console", (m) => ["error", "warning"].includes(m.type()) && errors.push(`${m.type()}: ${m.text().slice(0, 1500)}`)); page.on("pageerror", (e) => errors.push(String(e.stack ?? e).slice(0, 600)));
await page.goto(url, { waitUntil: "load", timeout: 90000 });
await page.waitForFunction(() => window.__play || window.__site, null, { timeout: 60000 });
await page.evaluate(() => (window.__play ?? window.__site).ready());
const segs = await page.evaluate(() => (window.__play ?? window.__site).segs.map((s) => [s.type, s.a, s.b]));
const at = flag("at") ? String(flag("at")).split(",").map(Number) : segs.flatMap(([t, a, b]) => (t === "scene" ? (b - a > 5 ? [0.02, 0.14, 0.27, 0.4, 0.52, 0.64, 0.76, 0.88, 0.99] : b - a > 3 ? [0.02, 0.2, 0.4, 0.55, 0.7, 0.85, 0.99] : [0.05, 0.6]) : [0.12, 0.3, 0.5, 0.7, 0.88]).map((f) => a + (b - a) * f));
let last = null; const segOf = (p) => segs.findIndex((s) => p < s[2]);
for (const p of at) {
  if (segOf(p) !== last) { const s = segs[segOf(p)]; await page.evaluate((q) => (window.__play ?? window.__site).force(q), s[1] + 0.001); await page.waitForTimeout(700); await page.evaluate(() => (window.__play ?? window.__site).ready()); last = segOf(p); }
  await page.evaluate((q) => (window.__play ?? window.__site).force(q), p); await page.waitForTimeout(p < 1 ? 2600 : 900);
  await page.screenshot({ path: `${out}/${p.toFixed(2).padStart(5, "0")}.jpg`, type: "jpeg", quality: 88 });
}
console.log(JSON.stringify({ shots: at.length, overflow: await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), errors: [...new Set(errors)] }, null, 1));
await br.close();
