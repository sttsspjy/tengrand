// Builds the chooser's stills, hover films and catalog from the running dev server.
//   node tools/media.mjs catalog            writes public/media/catalog.json
//   node tools/media.mjs world <id>         stills for every scene and palette, a film per scene, a film of the whole world
//   node tools/media.mjs trans <id> [mix]   a still and film of one transition
import { chromium } from "playwright-core";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
const [mode, id, mixArg] = process.argv.slice(2);
const OUT = "public/media", BASE = "http://127.0.0.1:3217";
const br = await chromium.launch({ channel: "msedge", headless: true, args: ["--use-angle=d3d11", "--ignore-gpu-blocklist"] });
const open = async (qs, w = 1280, h = 720) => { const p = await br.newPage({ viewport: { width: w, height: h } }); await p.goto(`${BASE}/play.html?${qs}`); await p.waitForFunction(() => window.__play, null, { timeout: 40000 }); await p.evaluate(() => window.__play.ready()); await p.waitForTimeout(500); return p; };
const film = async (p, positions, out) => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "tgfilm-"));
  for (const [i, y] of positions.entries()) { await p.evaluate((y) => new Promise((r) => { window.__play.force(y); requestAnimationFrame(() => requestAnimationFrame(r)); }), y); await p.screenshot({ path: path.join(tmp, `${String(i).padStart(4, "0")}.jpg`), type: "jpeg", quality: 90 }); }
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-framerate", "24", "-i", path.join(tmp, "%04d.jpg"), "-vf", "scale=800:-2:flags=lanczos", "-c:v", "libx264", "-crf", "25", "-preset", "slow", "-pix_fmt", "yuv420p", "-movflags", "+faststart", out]);
  fs.rmSync(tmp, { recursive: true });
};
const lin = (a, b, n) => Array.from({ length: n }, (_, i) => a + ((b - a) * i) / (n - 1));
if (mode === "catalog") {
  const p = await br.newPage(); await p.goto(`${BASE}/catalog.html`); await p.waitForFunction(() => window.__catalog, null, { timeout: 60000 });
  const c = await p.evaluate(() => window.__catalog); const bad = c.bad; delete c.bad;
  const order = (process.argv[3] ?? "").split(",").filter(Boolean); if (order.length) c.worlds = order.map((i) => c.worlds.find((w) => w.id === i)).filter(Boolean);
  fs.mkdirSync(OUT, { recursive: true }); fs.writeFileSync(`${OUT}/catalog.json`, JSON.stringify(c)); console.log("worlds", c.worlds.length, "transitions", c.transitions.length, "bad", bad);
} else if (mode === "world") {
  const c = JSON.parse(fs.readFileSync(`${OUT}/catalog.json`)), w = c.worlds.find((x) => x.id === id), dir = `${OUT}/${id}`; fs.mkdirSync(dir, { recursive: true });
  await Promise.all(w.palettes.map(async (pal) => { const p = await open(`world=${id}&palette=${pal.id}`, 1600, 900); for (const [k, s] of w.scenes.entries()) { for (const d of [-0.05, 0]) { await p.evaluate(([k, f]) => window.__play.force(window.__play.posOf(k, f)), [k, Math.max(0, s.still + d)]); await p.waitForTimeout(d ? 200 : 900); } await p.screenshot({ path: `${dir}/_${s.id}.${pal.id}.jpg`, type: "jpeg", quality: 92 }); execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", `${dir}/_${s.id}.${pal.id}.jpg`, "-vf", "scale=1100:-2:flags=lanczos", "-q:v", "4", `${dir}/${s.id}.${pal.id}.jpg`]); fs.rmSync(`${dir}/_${s.id}.${pal.id}.jpg`); } await p.close(); }));
  const p = await open(`world=${id}`); const pos = (k, f) => p.evaluate(([k, f]) => window.__play.posOf(k, f), [k, f]); const total = await p.evaluate(() => window.__play.total);
  for (const [k, s] of w.scenes.entries()) { const last = k === w.scenes.length - 1; const out = w.pack || last ? await pos(k, w.pack ? s.hold[1] : 1) : await pos(k, 1); await film(p, lin(await pos(k, w.pack ? 0 : s.hold[0]), out, 60), `${dir}/${s.id}.mp4`); if (!w.pack && !last) await film(p, lin(await pos(k, s.hold[1]), await pos(k + 1, w.scenes[k + 1].hold[0]), 40), `${dir}/${s.id}.out.mp4`); }
  if (!w.pack) await film(p, lin(0, total, 220), `${dir}/film.mp4`);
  console.log(id, "done");
} else {
  const c = JSON.parse(fs.readFileSync(`${OUT}/catalog.json`)); fs.mkdirSync(`${OUT}/t`, { recursive: true });
  const p = await open(`mix=${mixArg}&t=${id}`); const [a, b] = await p.evaluate(() => { const s = window.__play.segs.find((q) => q.type === "trans"); window.__play.force(s.a + 0.01); return [s.a, s.b]; }); await p.waitForTimeout(3500); await p.evaluate(() => window.__play.ready());
  await film(p, [...Array(6).fill(a - 0.01), ...lin(a, b, 44), ...Array(8).fill(b + 0.01)], `${OUT}/t/${id}.mp4`);
  await p.evaluate((y) => window.__play.force(y), a + (b - a) * 0.5); await p.waitForTimeout(500); await p.screenshot({ path: `${OUT}/t/${id}.jpg`, type: "jpeg", quality: 80 });
  console.log(id, "done", c.transitions.length);
}
await br.close();
