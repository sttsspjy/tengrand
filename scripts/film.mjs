// Headless Edge filmstrip: screenshots a route at evenly spaced scroll positions between two fractions of its scroll range.
// Usage: node scripts/film.mjs / outDir [--n=24] [--from=0] [--to=1] [--mobile] [--reduce] [--base=http://localhost:3000] [--w=1600 --h=900]
//        node scripts/film.mjs / outDir --u=2.5,3,3.5   (story positions; uses window.__mnMarks from ?debug)
//        [--hover=x,y] moves the pointer there before each shot; [--settle=1500] ms to wait after each scroll
import { chromium } from "playwright-core";
import fs from "node:fs";
import path from "node:path";

const args = process.argv.slice(2);
const flag = (k, d) => (args.find((a) => a.startsWith(`--${k}=`)) ?? `--${k}=${d}`).slice(k.length + 3);
const [routeArg = "/", outArg] = args.filter((a) => !a.startsWith("--"));
const route = "/" + routeArg.replace(/^[A-Za-z]:\/.*?\/Git\//, "").replace(/^\/+/, "");
const outDir = outArg ?? `shots_film${route.replace(/\//g, "_")}`;
const mobile = args.includes("--mobile");
const n = Number(flag("n", 24));
const from = Number(flag("from", 0));
const to = Number(flag("to", 1));
const base = flag("base", "http://localhost:3000");
const vp = mobile ? { width: 390, height: 844 } : { width: Number(flag("w", 1600)), height: Number(flag("h", 900)) };

fs.mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch({
  channel: "msedge",
  headless: true,
  args: ["--enable-gpu", "--use-angle=d3d11", "--ignore-gpu-blocklist", "--enable-unsafe-swiftshader"],
});
const page = await browser.newPage({
  viewport: vp,
  deviceScaleFactor: 1,
  isMobile: mobile,
  hasTouch: mobile,
  reducedMotion: args.includes("--reduce") ? "reduce" : "no-preference",
});
const errors = [];
page.on("console", (m) => m.type() === "error" && errors.push(`console: ${m.text()}`));
page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));

const us = flag("u", "").split(",").filter(Boolean).map(Number);
const hover = flag("hover", "").split(",").filter(Boolean).map(Number);
const settle = Number(flag("settle", 1500));
const res = await page.goto(base + route + (us.length ? "?debug" : ""), { waitUntil: "load", timeout: 120000 });
await page.waitForTimeout(4500);
const max = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
const frames = [];
// Scroll targets: story positions inverted through the director's [scrollY, u] marks, or even fractions of the range.
let targets;
if (us.length) {
  const marks = await page.evaluate(() => window.__mnMarks ?? null);
  if (!marks) throw new Error("window.__mnMarks missing: the director must export its marks when ?debug is set");
  const yAt = (u) => {
    for (let i = 1; i < marks.length; i++) {
      const [y0, u0] = marks[i - 1];
      const [y1, u1] = marks[i];
      if (u <= u1) return u1 === u0 ? y1 : y0 + ((y1 - y0) * (u - u0)) / (u1 - u0);
    }
    return marks[marks.length - 1][0];
  };
  targets = us.map((u) => ({ y: Math.round(yAt(u)), tag: "u" + u.toFixed(2).replace(".", "_") }));
} else {
  targets = Array.from({ length: n }, (_, i) => {
    const f = n === 1 ? from : from + ((to - from) * i) / (n - 1);
    return { y: Math.round(max * f), tag: String(Math.round(f * 1000)) };
  });
}
for (let i = 0; i < targets.length; i++) {
  const { y, tag } = targets[i];
  await page.evaluate((y) => window.scrollTo(0, y), y);
  if (hover.length === 2) await page.mouse.move(hover[0], hover[1]);
  await page.waitForTimeout(settle);
  const name = `${String(i).padStart(2, "0")}_${tag}.png`;
  await page.screenshot({ path: path.join(outDir, name) });
  frames.push({ name, y });
}
const hOverflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
console.log(JSON.stringify({ route, status: res?.status(), viewport: vp, max, frames: frames.length, horizontalOverflow: hOverflow, errors, outDir: path.resolve(outDir) }, null, 2));
await browser.close();
