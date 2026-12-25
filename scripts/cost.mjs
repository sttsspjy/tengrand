// What one frame of each scene costs, in milliseconds, drawn back to back and waited for.
// node scripts/cost.mjs "<url>" [--luid=0,66223] [--w=1920 --h=1080] [--dpr=1] [--only=pins,paper]
import { chromium } from "playwright-core";
import os from "node:os"; import path from "node:path"; import fs from "node:fs";
const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split("=").slice(1).join("=") ?? d;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "tg-cost-")), luid = arg("luid", "");
const ctx = await chromium.launchPersistentContext(dir, { channel: "msedge", headless: true, viewport: { width: +arg("w", 1920), height: +arg("h", 1080) }, deviceScaleFactor: +arg("dpr", 1), args: ["--enable-gpu", "--use-angle=d3d11", "--ignore-gpu-blocklist", ...(luid ? [`--use-adapter-luid=${luid}`] : [])] });
const page = ctx.pages()[0]; page.on("pageerror", (e) => console.log("error", e.message)); page.on("console", (m) => m.type() === "error" && console.log("console", m.text()));
await page.goto(process.argv[2]); await page.waitForFunction(() => window.__site, null, { timeout: 60000 });
const out = await page.evaluate(async (only) => {
  const s = window.__site; await s.ready(); const px = new Uint8Array(4), res = { cost: +s.quality.cost.toFixed(2) }, at = { crowd: [0.4, 2.5, 4.12, 4.25, 4.35, 4.6, 4.9], pins: [1.1, 1.35, 1.5, 1.8], paper: [3.2, 3.5], cord: [5.8] };
  for (const id of Object.keys(at)) { if (only && !only.includes(id)) continue; const L = s.layers[id], c = L.el.querySelector("canvas"), gl = c.getContext("webgl2"), wait = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    for (const u of at[id]) { const seg = s.segs.find((q) => q.type === "scene" && q.world === id && u >= q.u0 && u <= q.u1); if (seg) s.force(seg.a + ((seg.b - seg.a) * (u - seg.u0)) / (seg.u1 - seg.u0)); await new Promise((r) => setTimeout(r, 900));
      const p = { x: 0.5, y: 0.5, dx: 0, dy: 0, active: false }, one = (i) => { L.inst.again?.(); L.inst.frame(u, 5 + i / 60, 1 / 60, p); }; for (let i = 0; i < 5; i++) one(i); wait(); let js = 0; const t = performance.now(); for (let i = 0; i < 30; i++) { const q = performance.now(); one(i); js += performance.now() - q; wait(); }
      res[`${id} ${u}`] = `${((performance.now() - t) / 30).toFixed(1)} ms, script ${(js / 30).toFixed(1)}, ${c.width}x${c.height}`; } }
  return res; }, arg("only", "") ? arg("only", "").split(",") : null);
console.log(JSON.stringify(out, null, 1)); await ctx.close(); fs.rmSync(dir, { recursive: true, force: true });
