// Stills of real scenes, used by look.mjs so a transition can be judged without running two worlds. node transitions/louvre/grab.mjs <outdir> loud:hero,... [--mobile]
import { chromium } from "playwright-core"; import fs from "node:fs"; import path from "node:path"; import os from "node:os";
const [dir, list] = process.argv.slice(2), mobile = process.argv.includes("--mobile"), W = mobile ? 390 : 1600, H = mobile ? 844 : 900;
const locks = path.join(os.tmpdir(), "tg-shot-locks"); fs.mkdirSync(locks, { recursive: true }); let held = null; process.on("exit", () => held && fs.rmSync(held, { force: true }));
while (!held) { for (let i = 0; i < 4 && !held; i++) { const f = path.join(locks, `s${i}`); try { if (fs.existsSync(f) && Date.now() - fs.statSync(f).mtimeMs > 150000) fs.rmSync(f, { force: true }); fs.writeFileSync(f, String(process.pid), { flag: "wx" }); held = f; } catch {} } if (!held) await new Promise((r) => setTimeout(r, 400)); }
const beat = setInterval(() => fs.utimesSync(held, new Date(), new Date()), 20000);
const br = await chromium.launch({ channel: "msedge", headless: true, args: ["--use-angle=d3d11", "--ignore-gpu-blocklist", "--disable-features=LocalNetworkAccessChecks"] });
const jf = path.join(dir, "themes.json"), themes = fs.existsSync(jf) ? JSON.parse(fs.readFileSync(jf)) : {};
for (const it of list.split(",")) {
  const [w, s, pal] = it.split(":"), page = await br.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: mobile ? 2 : 1 });
  await page.route("**/play.html*", async (r) => { const q = await r.fetch(); await r.fulfill({ response: q, body: (await q.text()).replace(/player\/player\.js(\?[^"']*)?/g, `player/player.js?fresh=${Date.now()}`) }); });
  await page.route("**/play.html?html-proxy*", async (r) => { const q = await r.fetch(); await r.fulfill({ response: q, body: (await q.text()).replace(/player\/player\.js(\?[^"']*)?/g, `player/player.js?fresh=${Date.now()}`) }); });
  try {
    await page.goto(`http://127.0.0.1:3217/play.html?world=${w}&scene=${s}${pal ? `&palette=${pal}` : ""}`); await page.waitForFunction(() => window.__play, null, { timeout: 40000 }); await page.evaluate(() => Promise.race([window.__play.ready(), new Promise((r) => setTimeout(r, 25000))]));
    const th = await page.evaluate((pal) => { const p = window.__play, st = p.steps[0], sc = st.world.scenes[st.i]; p.force(p.posOf(0, (sc.hold[0] + sc.hold[1]) / 2)); return { ...st.world.theme, ...(st.world.palettes?.find((q) => q.id === pal) ?? st.world.palettes?.[0]), ...(sc.theme ?? {}) }; }, pal);
    await page.waitForTimeout(1800); const n = `${w}-${s}${pal ? `-${pal}` : ""}`; await page.screenshot({ path: path.join(dir, `${n}${mobile ? "-m" : ""}.jpg`), type: "jpeg", quality: 93 }); themes[n] = th; console.log(n, th.ground, th.ink, th.accent);
  } catch (e) { console.log(it, "failed", String(e).slice(0, 200)); }
  await page.close();
}
fs.writeFileSync(jf, JSON.stringify(themes, null, 1)); clearInterval(beat); await br.close(); process.exit(0);
