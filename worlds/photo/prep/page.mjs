// one screenshot of any page: node page.mjs url out w h   (takes one of the shared browser slots)
import { chromium } from "playwright-core"; import fs from "node:fs"; import path from "node:path"; import os from "node:os";
const [url, out, w = 1600, h = 900] = process.argv.slice(2); const locks = path.join(os.tmpdir(), "tg-shot-locks"); fs.mkdirSync(locks, { recursive: true }); let f;
for (;;) { for (let i = 0; i < 4 && !f; i++) { const p = path.join(locks, "s" + i); try { fs.writeFileSync(p, String(process.pid), { flag: "wx" }); f = p; } catch {} } if (f) break; await new Promise((r) => setTimeout(r, 500)); }
process.on("exit", () => fs.rmSync(f, { force: true }));
const b = await chromium.launch({ channel: "msedge", headless: true }); const p = await b.newPage({ viewport: { width: +w, height: +h } }); await p.goto(url); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(500); await p.screenshot({ path: out }); await b.close(); process.exit(0);
