// Mount, live palette change, resize, dispose, mount again; and where the slowest frames of one pass are.
import { chromium } from "playwright-core";
const br = await chromium.launch({ channel: "msedge", headless: true, args: ["--use-angle=d3d11", "--ignore-gpu-blocklist"] });
const page = await br.newPage({ viewport: { width: 1600, height: 900 } }); const errors = [];
page.on("console", (m) => /error|warning/.test(m.type()) && errors.push(m.text().slice(0, 300))); page.on("pageerror", (e) => errors.push(String(e)));
await page.goto("http://127.0.0.1:3217/play.html?world=zz-example", { waitUntil: "load" });
console.log(JSON.stringify(await page.evaluate(async () => {
  const w = (await import("/worlds/steppe/index.js")).default; const out = {}; const p = { x: .5, y: .5, dx: 0, dy: 0, down: false, active: false };
  const raf = () => new Promise(requestAnimationFrame); const before = document.head.children.length + document.body.children.length;
  for (let n = 0; n < 2; n++) { const root = document.createElement("div"); root.style.cssText = "position:fixed;inset:0;z-index:9999"; document.body.append(root); const t0 = performance.now(); const i = await w.mount(root, { palette: "summer", reduced: false, width: 1600, height: 900 }); out["mount" + n] = Math.round(performance.now() - t0);
    const c = root.querySelector("canvas"), slow = []; let last = await raf(); for (let k = 0; k <= 900; k++) { const u = k / 150; const s = performance.now(); i.frame(u, k / 60, 1 / 60, p); const cpu = performance.now() - s; const now = await raf(); if (now - last > 12 || cpu > 8) slow.push([+u.toFixed(2), Math.round(now - last), Math.round(cpu)]); last = now; } out["slow" + n] = slow;
    for (const id of ["snow", "autumn"]) { i.setPalette(id); i.frame(1.5, 1, .016, p); } i.resize(390, 844); i.frame(3.5, 1, .016, p); i.resize(1600, 900); i.frame(5.7, 1, .016, p); i.press(.5, .8); i.frame(5.7, 1.1, .016, p);
    const gl = c.getContext("webgl2"); i.dispose(); await new Promise((r) => setTimeout(r, 100)); out["lost" + n] = gl.isContextLost(); root.remove(); }
  out.leftInPage = document.head.children.length + document.body.children.length - before; return out;
}), null, 1).replace(/\n\s+/g, " ")); console.log(errors); await br.close();
