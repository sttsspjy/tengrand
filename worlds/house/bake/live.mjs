// checks: live palette change, keyboard focus, smallest letters, contrast of nothing overlapping the window
import { chromium } from "playwright-core";
import fs from "node:fs";
const br = await chromium.launch({ channel: "msedge", headless: true, args: ["--use-angle=d3d11", "--ignore-gpu-blocklist"] });
for (const [w, h, m] of [[1600, 900, false], [390, 844, true]]) {
  const p = await br.newPage({ viewport: { width: w, height: h }, isMobile: m, hasTouch: m }); const errs = []; p.on("console", (x) => x.type() === "error" && errs.push(x.text())); p.on("pageerror", (e) => errs.push(String(e)));
  await p.route("**/player/player.js", async (r) => { const q = await fetch("http://127.0.0.1:3217/player/player.js?v=" + Date.now()); r.fulfill({ status: 200, contentType: "text/javascript", body: await q.text() }); });
  let bytes = 0; p.on("response", async (r) => { try { if (/house|assets|\.webp|\.png|woff/.test(r.url())) bytes += (await r.body()).length; } catch {} });
  await p.goto("http://127.0.0.1:3217/play.html?world=house"); await p.waitForFunction(() => window.__play); await p.evaluate(() => window.__play.ready()); await p.waitForTimeout(500);
  console.log(w, "bytes MB", (bytes / 1e6).toFixed(2), Object.keys(await p.evaluate(() => Object.fromEntries(Object.keys(window.__play).map((k) => [k, 1])))).join(" "));
  for (const u of [0.3, 2.5, 3.31, 3.69, 4.19, 4.42, 4.64, 4.86, 5.7]) {
    await p.evaluate((v) => { const q = window.__play; q.force(q.posOf(Math.floor(v), v % 1)); }, u); await p.waitForTimeout(900);
    const r = await p.evaluate(() => { let min = 99, out = [], items = []; const T = document.createTreeWalker(document.querySelector(".hs"), 4); while (T.nextNode()) { const e = T.currentNode.parentElement, c = getComputedStyle(e); if (!T.currentNode.textContent.trim() || c.visibility === "hidden" || e.closest(".hs-ghost")) continue; const R = document.createRange(); R.selectNode(T.currentNode); const b = R.getBoundingClientRect(); if (!b.width) continue; const s = parseFloat(c.fontSize); min = Math.min(min, s); if (b.left < 8 || b.right > innerWidth - 8 || b.top < 0 || b.bottom > innerHeight - 8) out.push(T.currentNode.textContent.slice(0, 20)); items.push(1); } return { min, out, n: items.length }; });
    console.log(u, JSON.stringify(r));
  }
  if (!m) { // tab through
    await p.evaluate(() => { const q = window.__play; q.force(q.posOf(3, 0.2)); }); await p.waitForTimeout(500); const seen = []; for (let i = 0; i < 14; i++) { await p.keyboard.press("Tab"); seen.push(await p.evaluate(() => (document.activeElement?.textContent ?? "").slice(0, 18))); } console.log("tab", seen.join(" | "));
  }
  console.log("errors", errs); await p.close();
}
await br.close();
